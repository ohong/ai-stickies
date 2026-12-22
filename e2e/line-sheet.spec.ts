import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import sharp from 'sharp'

const code = 'set-' + 's'.repeat(27)
const sheetUrl = 'https://fixture.invalid/signed.png'

async function receiver(page: Page, origin: string, body: Buffer) {
  const requests: string[] = []
  await page.route('https://static.line-scdn.net/liff/**', route => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.liff = { init: async () => {}, isLoggedIn: () => true, isInClient: () => true, isApiAvailable: () => true }',
  }))
  await page.route('**/api/line/liff*', route => {
    const req = route.request()
    requests.push(req.headers()['content-type'] + ':' + req.postData())
    return route.fulfill({ json: { sheetUrl, expiresAt: Date.now() + 300_000 } })
  })
  await page.route(sheetUrl, route => route.fulfill({
    contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body,
  }))
  await page.goto(new URL('/line?pickup=' + code, origin).href)
  await expect(page).toHaveURL(/\/line$/)
  return requests
}

test.describe('LINE image sheets', () => {
  test.skip(!process.env.NEXT_PUBLIC_LINE_LIFF_ID, 'Enable LIFF on test server and runner')

  test('one upload, independent browser, explicit import, favorite and save', async ({ page, browser }) => {
    test.setTimeout(60_000)
    const uploads: Buffer[] = []
    await page.route('**/api/line/liff*', route => {
      const req = route.request()
      if (req.url().endsWith('?sheet') && req.headers()['content-type'] === 'image/png') {
        uploads.push(req.postDataBuffer()!)
      }
      return route.fulfill({ json: { code, expiresAt: Date.now() + 900_000 } })
    })
    await page.goto('/create/instant?sample=cat&set=1')
    const start = page.getByRole('button', { name: 'Open 8 images in LINE' })
    await start.click()
    expect(uploads).toHaveLength(0)
    await page.getByRole('button', { name: 'Upload 8 images' }).click()
    const launch = page.getByRole('link', { name: 'Open LINE', exact: true })
    await expect(launch).toHaveAttribute('href', 'https://liff.line.me/' + process.env.NEXT_PUBLIC_LINE_LIFF_ID + '?pickup=' + code,
      { timeout: 15_000 })
    await page.keyboard.press('Escape')
    await start.click()
    await expect(launch).toBeVisible()
    expect(uploads).toHaveLength(1)
    const sheet = uploads[0]
    expect(sheet.length).toBeLessThanOrEqual(3.75 * 1024 * 1024)
    expect(await sharp(sheet).metadata()).toMatchObject({ format: 'png', width: 1480, height: 640, channels: 4 })
    const cells = []
    for (let i = 0; i < 8; i++) {
      const alpha = await sharp(sheet).extract({
        left: i % 4 * 370, top: Math.floor(i / 4) * 320, width: 370, height: 320,
      }).extractChannel('alpha').raw().toBuffer()
      expect(alpha.includes(0) && alpha.includes(255)).toBe(true)
      cells.push(alpha)
    }
    const context = await browser.newContext({ locale: 'en-US' })
    try {
      const other = await context.newPage()
      const requests = await receiver(other, page.url(), sheet)
      await expect(other.getByRole('main').getByRole('checkbox')).toHaveCount(8)
      await expect(other.getByRole('button', { name: 'Image 8' })).toHaveCount(0)
      await other.getByRole('checkbox', { name: 'Image 3' }).uncheck()
      await other.getByRole('button', { name: 'Keep 7 in album' }).click()
      await expect(other.getByRole('button', { name: /^Image \d$/ })).toHaveCount(7)
      await expect(other.getByRole('button', { name: 'Image 3' })).toHaveCount(0)
      await other.getByRole('button', { name: 'Image 8' }).click()
      await other.getByRole('button', { name: 'Favorite', exact: true }).click()
      await expect(other.getByRole('button', { name: 'Remove favorite' })).toBeVisible()
      await other.reload()
      await other.getByRole('button', { name: 'Favorites' }).click()
      await other.getByRole('button', { name: 'Image 8' }).click()
      const download = other.waitForEvent('download')
      await other.getByRole('button', { name: 'Save image' }).click()
      const image = await readFile(await (await download).path())
      const alpha = await sharp(image).extractChannel('alpha').raw().toBuffer()
      expect(alpha.equals(cells[7])).toBe(true)
      expect(requests).toEqual(['text/plain:' + code])
    } finally {
      await context.close()
    }
  })

  test('a sheet missing artwork never offers a partial import', async ({ page, baseURL }) => {
    const empty = await sharp({ create: { width: 1480, height: 640, channels: 4, background: '#00000000' } }).png().toBuffer()
    const requests = await receiver(page, baseURL!, empty)
    await expect(page.getByText(/Link expired or unavailable/)).toBeVisible()
    await expect(page.getByRole('main').getByRole('checkbox')).toHaveCount(0)
    expect(requests).toEqual(['text/plain:' + code])
  })
})
