import { execFileSync } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
import sharp from 'sharp'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function fileFrom(page: Page, title: string) {
  const pending = page.waitForEvent('download')
  await button(page, title).click()
  return (await pending).path()
}

async function checkArchive(path: string, count: number) {
  execFileSync('unzip', ['-t', path])
  const names = execFileSync('unzip', ['-Z1', path], { encoding: 'utf8' }).trim().split('\n')
  const stickers = Array.from({ length: count }, (_, i) => String(i + 1).padStart(2, '0') + '.png')
  expect(names.sort()).toEqual(['main.png', 'tab.png', ...stickers].sort())
  expect((await stat(path)).size).toBeLessThan(60 * 1024 * 1024)
  for (const name of names) {
    const file = execFileSync('unzip', ['-p', path, name])
    const [width, height] = name === 'main.png' ? [240, 240] : name === 'tab.png' ? [96, 74] : [370, 320]
    expect(file.length).toBeLessThanOrEqual(300 * 1024)
    const image = sharp(file)
    const info = await image.metadata()
    expect(info).toMatchObject({ format: 'png', hasAlpha: true, space: 'srgb', width, height })
    expect(info.density).toBeGreaterThanOrEqual(72)
    const alpha = await image.extractChannel('alpha').raw().toBuffer()
    let margin = width
    for (let i = 0; i < alpha.length; i++)
      if (alpha[i]) {
        const x = i % width,
          y = Math.floor(i / width)
        margin = Math.min(margin, x, y, width - 1 - x, height - 1 - y)
      }
    expect(margin).toBeGreaterThanOrEqual(width === 370 ? 10 : 1)
    expect(margin).toBeLessThan(width / 3)
    expect(alpha.some(value => value === 255)).toBe(true)
  }
}

test('a camera roll portrait stays on device, survives brush undo and exports a real LINE set', async ({
  page,
}) => {
  const uploads: string[] = []
  page.on('request', request => {
    if (['POST', 'PUT'].includes(request.method()) && !request.url().includes('__next')) uploads.push(request.url())
  })
  await page.goto('/create/instant')
  await page.locator('input[type="file"]').setInputFiles('public/art/portrait.webp')
  await button(page, 'Adjust cutout').click()
  const canvas = page.locator('.cutout-canvas canvas')
  const middle = () =>
    canvas.evaluate(
      (node: HTMLCanvasElement) =>
        node.getContext('2d')!.getImageData(Math.floor(node.width / 2), Math.floor(node.height / 2), 1, 1).data[3]
    )
  await expect.poll(middle).toBe(255)
  const portrait = await canvas.evaluate((node: HTMLCanvasElement) => {
    const coverage = (x: number, y: number) => {
      const pixels = node.getContext('2d')!.getImageData(node.width * x, node.height * y, 12, 12).data
      return pixels.filter((value, i) => i % 4 === 3 && value > 128).length / 144
    }
    return { hair: coverage(0.718, 0.39), garden: coverage(0.35, 0.59) }
  })
  expect(portrait.hair).toBeGreaterThan(0.8)
  expect(portrait.garden).toBeLessThan(0.2)
  await canvas.click()
  await expect.poll(middle).toBe(0)
  await button(page, 'Undo').click()
  await expect.poll(middle).toBe(255)
  await button(page, 'Use cutout').click()
  await button(page, 'Preview on dark background').click()
  await button(page, 'Make 8 replies').click()
  await button(page, 'Reply 2 Thank you!').click()
  await page.getByRole('textbox', { name: 'Reply text' }).fill('平安喜樂')
  await button(page, 'Family').click()
  await expect(button(page, 'Reply 2 Did you eat?')).toBeVisible()
  const lang = page.getByRole('combobox', { name: 'Reply language' })
  await lang.selectOption('zh-TW')
  await expect(button(page, 'Reply 2 吃飽沒？')).toBeVisible()
  await lang.selectOption('ja')
  await expect(button(page, 'Reply 2 ごはん食べた？')).toBeVisible()
  await lang.selectOption('en')
  await button(page, 'Daily replies').click()
  await expect(button(page, 'Reply 2 平安喜樂')).toBeVisible()
  await checkArchive(await fileFrom(page, 'LINE ZIP'), 8)
  expect(uploads).toEqual([])
})

test('the share sheet gets eight fresh PNG files with the last edit', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: ({ files }: ShareData) => !!files?.length })
    Object.defineProperty(navigator, 'share', {
      value: async ({ files }: ShareData) => {
        if (files)
          Object.assign(window, {
            sent: await Promise.all(
              files.map(async file => ({
                type: file.type,
                bytes: file.size,
                name: file.name,
                sample: Array.from(new Uint8Array(await file.slice(-512).arrayBuffer())),
              }))
            ),
          })
      },
    })
  })
  await page.goto('/create/instant?sample=dog&set=1')
  const sent = () =>
    page.evaluate(
      () => (window as Window & { sent?: { name: string; type: string; bytes: number; sample: number[] }[] }).sent
    )
  const action = button(page, 'Share all 8')
  await action.click()
  await expect.poll(sent).toHaveLength(8)
  const first = (await sent())!
  expect(first.every(file => file.type === 'image/png' && file.bytes > 1000)).toBe(true)
  expect(new Set(first.map(file => file.name)).size).toBe(8)
  await button(page, 'Reply 1 Morning!').click()
  await page.getByRole('textbox', { name: 'Reply text' }).fill('Buongiorno!')
  await action.click()
  await expect.poll(async () => (await sent())?.[0]).not.toEqual(first[0])
  expect((await sent())!.slice(1)).toEqual(first.slice(1))
})

test('all themes are selectable with the same photo, filters, favorites and multiple grid sizes', async ({
  page,
}) => {
  await page.goto('/create/instant?sample=dog')
  await button(page, 'All 100').click()
  const all = page.locator('.theme-card')
  await expect(all).toHaveCount(100)
  const titles = await all.locator('span').allTextContents()
  expect(new Set(titles).size).toBe(100)
  await button(page, 'L').click()
  await expect(page.locator('.theme-grid')).toHaveAttribute('data-size', 'L')
  await page.getByRole('searchbox', { name: 'Search themes' }).fill('duck')
  await expect(all).toHaveCount(1)
  await button(page, 'Favorite Little duck').click()
  await button(page, 'Little duck').click()
  await expect(button(page, 'Little duck')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Customize').click()
  await button(page, 'Marine').click()
  await button(page, 'Flip').click()
  await page.getByRole('textbox', { name: 'Note' }).fill('台北')
  const result = await fileFrom(page, 'Save image')
  expect(await sharp(result).metadata()).toMatchObject({ width: 370, height: 320, hasAlpha: true })
  await page.reload()
  await button(page, 'All 100').click()
  await button(page, 'Favorites').click()
  await expect(all).toHaveCount(1)
  await expect(button(page, 'Little duck')).toBeVisible()
})

test('the album saves locally, reopens editable designs, groups and deletes only the selection', async ({
  page,
}) => {
  await page.goto('/en')
  await button(page, 'Corgi').click()
  await page.getByRole('link', { name: 'Edit Morning!' }).click()
  await expect(page.getByRole('textbox', { name: 'Message' })).toHaveValue('Morning!')
  await button(page, 'Keep in album').click()
  await page.getByRole('link', { name: 'Kept! Open album' }).click()
  await expect(button(page, 'Morning!')).toBeVisible()
  await page.reload()
  await button(page, 'Favorite Morning!').click()
  await button(page, 'Favorites').click()
  await button(page, 'Morning!').click()
  await button(page, 'Move').click()
  await page.getByPlaceholder('New folder name').fill('Family')
  await button(page, 'Move').click()
  await expect(button(page, 'Family')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Morning!').click()
  await page.getByRole('link', { name: 'Remix a copy' }).click()
  await page.getByRole('textbox', { name: 'Message' }).fill('またね')
  await button(page, 'Keep in album').click()
  await page.getByRole('link', { name: 'Kept! Open album' }).click()
  await button(page, 'またね').click()
  await button(page, 'Delete').click()
  await button(page, 'Cancel').click()
  await button(page, 'またね').click()
  await button(page, 'Delete').click()
  await button(page, 'Delete 1').click()
  await expect(page.locator('.album-card')).toHaveCount(1)
  await expect(button(page, 'Morning!')).toBeVisible()
})

test('saved sets can be combined for LINE, print and wallpaper with no sign-in', async ({ page }) => {
  test.setTimeout(70_000)
  for (const url of ['/create/styles?example=garden&set=1', '/create/instant?sample=cat&set=1']) {
    await page.goto(url)
    await button(page, 'Keep all 8').click()
    await expect(page.getByRole('link', { name: 'Kept! Open album' })).toBeVisible()
  }
  await page.getByRole('link', { name: 'Kept! Open album' }).click()
  await button(page, 'Select').click()
  await expect(button(page, 'LINE ZIP')).toBeDisabled()
  await button(page, 'Select all').click()
  await expect(page.getByText('16 selected')).toBeVisible()
  await button(page, 'LINE ZIP').click()
  await checkArchive(await fileFrom(page, 'Download LINE ZIP'), 16)
  await page.keyboard.press('Escape')
  await button(page, 'Print').click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Print', exact: true })).toBeEnabled({
    timeout: 15000,
  })
  const print = await fileFrom(page, 'Save PNG')
  expect(await sharp(print).metadata()).toMatchObject({ width: 2480, height: 3508, density: 300 })
  await page.keyboard.press('Escape')
  await button(page, 'Wallpaper').click()
  await button(page, 'Pattern').click()
  const wallpaper = await fileFrom(page, 'Save PNG')
  expect(await sharp(wallpaper).metadata()).toMatchObject({ width: 1290, height: 2796 })
  await button(page, 'Square widget').click()
  const square = await fileFrom(page, 'Save PNG')
  expect(await sharp(square).metadata()).toMatchObject({ width: 1080, height: 1080 })
  await button(page, 'Wide widget').click()
  const wide = await fileFrom(page, 'Save PNG')
  expect(await sharp(wide).metadata()).toMatchObject({ width: 1500, height: 720 })
})

test('an edited cutout survives a canceled or invalid replacement and can be saved again', async ({ page }) => {
  await page.goto('/create/instant?sample=dog&reply=1')
  const caption = page.getByRole('textbox', { name: 'Message' })
  await caption.fill('See you!')
  await button(page, 'Keep in album').click()
  await expect(page.getByRole('link', { name: 'Kept! Open album' })).toBeVisible()
  await button(page, 'Adjust cutout').click()
  const canvas = page.locator('.cutout-canvas canvas')
  await canvas.click()
  await button(page, 'Use cutout').click()
  await button(page, 'Keep in album').click()
  await expect(page.getByRole('link', { name: 'Kept! Open album' })).toBeVisible()
  await button(page, 'Change photo').click()
  const oversized = Buffer.alloc(48)
  oversized.writeUInt32BE(0x89504e47)
  oversized.writeUInt32BE(12000, 16)
  oversized.writeUInt32BE(9000, 20)
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: oversized })
  await expect(page.getByText(/80 megapixels/)).toBeVisible()
  await button(page, 'Back to my sticker').click()
  await expect(caption).toHaveValue('See you!')
  await page.getByRole('link', { name: 'My album' }).last().click()
  await expect(page.locator('.album-card')).toHaveCount(2)
})

test('reads large photo dimensions even after long JPEG metadata and inside AVIF or HEIC containers', async ({
  page,
}) => {
  const avif = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#ffaabb' } })
    .avif()
    .toBuffer()
  const extent = avif.indexOf('ispe')
  expect(extent).toBeGreaterThan(0)
  avif.writeUInt32BE(12000, extent + 8)
  avif.writeUInt32BE(9000, extent + 12)
  const heic = Buffer.from(avif)
  heic.write('heic', 8)
  const appMarker = Buffer.alloc(65537)
  appMarker.writeUInt32BE(0xffe1ffff)
  const jpeg = Buffer.concat([
    Buffer.from([255, 216]),
    ...Array(5).fill(appMarker),
    Buffer.from([255, 192, 0, 17, 8, 0x23, 0x28, 0x2e, 0xe0]),
  ])
  for (const [ext, buffer] of [
    ['avif', avif],
    ['heic', heic],
    ['jpeg', jpeg],
  ] as const) {
    await page.goto('/create/instant')
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: 'large.' + ext, mimeType: 'image/' + ext, buffer })
    await expect(page.getByText(/80 megapixels/)).toBeVisible()
  }
})

test('keyboard focus returns to the editor after preview dialogs close', async ({ page }) => {
  await page.goto('/create/instant?sample=cat')
  for (const name of ['All 100', 'Make 8 replies', 'Adjust cutout']) {
    const launch = button(page, name)
    await launch.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(launch).toBeFocused()
  }
})

test('a live capture stops the camera and lets you return to the original cutout', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 480
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 640, 480)
    ctx.fillStyle = 'red'
    ctx.beginPath()
    ctx.arc(320, 220, 115, 0, Math.PI * 2)
    ctx.fill()
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          const stream = canvas.captureStream(12)
          const id = setInterval(() => {
            if (!stream.active) clearInterval(id)
            else ctx.fillRect(318, 219, 1, 1)
          }, 80)
          Object.assign(window, { capture: stream })
          return stream
        },
      },
    })
  })
  await page.goto('/create/instant')
  await button(page, 'Camera').click()
  await button(page, 'Take photo').click()
  await expect(button(page, 'Save image')).toBeEnabled()
  await expect
    .poll(() => page.evaluate(() => (window as Window & { capture?: MediaStream }).capture?.active))
    .toBe(false)
  await button(page, 'Adjust cutout').click()
  await button(page, 'Oval').click()
  await button(page, 'Use cutout').click()
  await button(page, 'Adjust cutout').click()
  await button(page, 'Original').click()
  await button(page, 'Use cutout').click()
  await button(page, 'No frame').click()
  const result = await fileFrom(page, 'Save image')
  const pixels = await sharp(result).raw().toBuffer()
  expect(pixels[3]).toBe(0)
  const i = (160 * 370 + 185) * 4
  expect([...pixels.subarray(i, i + 4)]).toEqual([255, 0, 0, 255])
})

test('changing the photo allows selecting the same example and changing a poster caption', async ({ page }) => {
  await page.goto('/create/instant?sample=dog&theme=love-letter')
  await button(page, 'Change photo').click()
  await page.getByRole('link', { name: 'Puppy' }).click()
  await button(page, 'All 100').click()
  await button(page, 'Sunday special').click()
  await button(page, 'Edit message').click()
  const text = page.getByRole('textbox', { name: 'Message' })
  await expect(text).toHaveValue('YUM!')
  await text.fill('Delicious!')
  await button(page, 'All 100').click()
  await button(page, 'Express').click()
  await expect(text).toHaveValue('Delicious!')
  await expect(button(page, 'Save image')).toBeEnabled()
})

test('camera refuses gracefully and offers a working library fallback', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: async () => {
          throw new Error('Permissions denied')
        },
      },
    })
  })
  await page.goto('/create/instant')
  await button(page, 'Camera').click()
  await expect(page.getByText(/allow camera access/i)).toBeVisible()
  const picker = page.waitForEvent('filechooser')
  await button(page, 'Use phone camera or library').click()
  await (await picker).setFiles('public/art/cat.webp')
  await expect(button(page, 'Save image')).toBeEnabled()
})

for (const [locale, cta, edit, keep] of [
  ['ja', '8枚セットを試す', '8枚まとめて作る', '8枚を保存'],
  ['zh-TW', '試試這 8 張貼圖', '一鍵做 8 張', '收藏 8 張'],
]) {
  test('the ' + locale + ' landing page can open and edit the sample set', async ({ page }) => {
    await page.goto('/' + locale)
    await page.getByRole('link', { name: cta }).click()
    await expect(button(page, keep)).toBeEnabled()
    await page.keyboard.press('Escape')
    await expect(button(page, edit)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  })
}

test('a ready-made reply replays, keeps its animation on download and leads to the chosen drawing style', async ({ page }) => {
  await page.route('**/api/session*', route => route.fulfill({
    json: { success: true, data: { sessionId: 'demo', remainingGenerations: 5, history: [], latestUpload: null } },
  }))
  await page.goto('/en')
  await page.getByRole('link', { name: 'Free animated stickers' }).click()
  await button(page, 'Big hug').click()
  const preview = page.locator('.sunny-play img')
  await expect(preview).toHaveAttribute('src', /04\.webp$/)
  await page.locator('.sunny-play').click()
  await expect(preview).toHaveAttribute('src', /^blob:/)
  const before = await preview.getAttribute('src')
  await page.locator('.sunny-play').click()
  await expect(preview).toHaveAttribute('src', /^blob:/)
  await expect(preview).not.toHaveAttribute('src', before!)
  const saved = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Save animation' }).click()
  const bytes = await readFile(await (await saved).path())
  expect(bytes.includes(Buffer.from('acTL'))).toBe(true)
  expect(bytes.equals(await readFile('public/art/sunny/04.png'))).toBe(true)

  await button(page, 'Art styles').click()
  await button(page, 'Tea shop stamp').click()
  await page.getByRole('link', { name: 'Try this style on my photo' }).click()
  await expect(page.getByText('Art style · Tea shop stamp')).toBeVisible()
})

test('animated replies use the current artwork and save transparent APNGs without a new generation', async ({ page }) => {
  const writes: string[] = []
  page.on('request', req => {
    if (req.method() === 'POST' && req.url().includes('/api/')) writes.push(req.url())
  })
  await page.goto('/create/instant?sample=cat&reply=1')
  await page.getByRole('textbox', { name: 'Message' }).fill('See you!')
  await button(page, 'Animate').click()
  const dialog = page.getByRole('dialog')
  const save = dialog.getByRole('link', { name: 'Save animation' })
  const files: Buffer[] = []
  for (const effect of ['Sparkles', 'Hearts', 'Confetti']) {
    await dialog.getByRole('button', { name: effect }).click()
    await expect(dialog.getByRole('img')).toBeVisible()
    await expect(save).toHaveAttribute('download', 'sticker-' + effect.toLowerCase() + '.png')
    const pending = page.waitForEvent('download')
    await save.click()
    const file = await readFile(await (await pending).path())
    expect(file.length).toBeLessThan(1_000_000)
    expect(await sharp(file).metadata()).toMatchObject({ width: 320, height: 270, hasAlpha: true })
    expect(file.toString('ascii', 37, 41)).toBe('acTL')
    expect(file.readUInt32BE(41)).toBe(16)
    expect(file.readUInt32BE(45)).toBe(2)
    files.push(file)
  }
  expect(new Set(files.map(file => file.toString('base64'))).size).toBe(3)
  await dialog.getByRole('button', { name: 'Replay' }).click()
  await expect(save).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page, 'Animate')).toBeFocused()
  expect(writes).toEqual([])
})
