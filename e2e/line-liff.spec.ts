import { test, expect, type Page } from '@playwright/test'
import sharp from 'sharp'

const code = 'liff-' + 'a'.repeat(27)
const message = {
  type: 'image',
  originalContentUrl: 'https://fixture.invalid/image.png',
  previewImageUrl: 'https://fixture.invalid/preview.png',
}

async function fixture(page: Page, available: boolean, interrupt = false) {
  const image = await sharp({ create: { width: 370, height: 320, channels: 4, background: '#078443' } })
    .png()
    .toBuffer()
  const requests: string[] = []
  await page.route('https://static.line-scdn.net/liff/**', route =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.calls = []; window.liff = {
      init: async ({ liffId }) => { if (!liffId) throw Error() },
      isLoggedIn: () => true,
      isInClient: () => ${available},
      isApiAvailable: name => name === 'shareTargetPicker' && ${available},
      shareTargetPicker: async messages => {
        window.calls.push(messages)
        if (window.calls.length > 1) return { status: 'success' }
      }
    }`,
    })
  )
  let interrupted = false
  await page.route('https://fixture.invalid/**', route => {
    if (interrupt && !interrupted) {
      interrupted = true
      return route.fulfill({ status: 503 })
    }
    return route.fulfill({
      contentType: 'image/png',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: image,
    })
  })
  await page.route('**/api/line/liff*', route => {
    const req = route.request()
    requests.push(req.headers()['content-type'] === 'image/png' ? 'png' : (req.postData() ?? ''))
    if (req.url().endsWith('?launch')) {
      return route.fulfill({ json: { code, expiresAt: Date.now() + 900_000 } })
    }
    return route.fulfill({ json: { message, expiresAt: Date.now() + 1_200_000 } })
  })
  await page.goto('/line?pickup=' + code)
  if (!available) {
    const open = page.getByRole('button', { name: 'Open in this browser' })
    await expect(open).toBeVisible()
    expect(requests).toEqual([])
    await open.click()
  }
  if (interrupt) await page.getByRole('button', { name: 'Retry download' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page).toHaveURL(/\/line$/)
  expect(requests).toEqual([code])
  return requests
}

test.describe('LIFF with local LINE and transfer fixtures', () => {
  test.skip(
    !process.env.NEXT_PUBLIC_LINE_LIFF_ID,
    'Set NEXT_PUBLIC_LINE_LIFF_ID on the test server and runner'
  )

  test('only a user gesture shares an image, cancellation can be retried, favorites persist', async ({
    page,
  }) => {
    const requests = await fixture(page, true)
    const calls = () => page.evaluate(() => (window as Window & { calls?: unknown[] }).calls)
    expect(await calls()).toEqual([])
    const choose = page.getByRole('button', { name: 'Choose chats in LINE' })
    await choose.click()
    await expect(page.getByText(/Picker closed/)).toBeVisible()
    expect(await calls()).toEqual([[message]])
    await choose.click()
    await expect(page.getByText('Sent in LINE.')).toBeVisible()
    await page.getByRole('button', { name: 'Keep in album' }).click()
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible()
    await page.reload()
    await page.getByRole('button', { name: 'Your image' }).click()
    await page.getByRole('button', { name: 'Favorite', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Remove favorite' })).toBeVisible()
    await page.reload()
    await page.getByRole('button', { name: 'Favorites' }).click()
    await page.getByRole('button', { name: 'Your image' }).click()
    expect(requests).toEqual([code])
    await page.getByRole('button', { name: 'Prepare for LINE' }).click()
    await expect(choose).toBeVisible()
    expect(requests).toEqual([code, 'png'])
    expect(await calls()).toEqual([])
  })

  test('a dropped image download can retry without spending the one-time code twice', async ({ page }) => {
    const requests = await fixture(page, true, true)
    await expect(page.getByRole('button', { name: 'Choose chats in LINE' })).toBeVisible()
    expect(requests).toEqual([code])
  })

  test('a browser without a picker can open a saved image in LINE and replace a spent link', async ({ page }) => {
    const requests = await fixture(page, false)
    await expect(page.getByRole('button', { name: 'Choose chats in LINE' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Save image' })).toBeVisible()
    await page.getByRole('button', { name: 'Keep in album' }).click()
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toBeVisible()
    await page.reload()
    await page.getByRole('button', { name: 'Your image' }).click()
    const prepare = page.getByRole('button', { name: 'Prepare for LINE' })
    await prepare.click()
    await expect(page.getByRole('link', { name: 'Open LINE', exact: true })).toHaveAttribute(
      'href', 'https://liff.line.me/' + process.env.NEXT_PUBLIC_LINE_LIFF_ID + '?pickup=' + code
    )
    await page.getByRole('button', { name: 'Already used? Prepare again' }).click()
    await expect(prepare).toBeVisible()
    expect(requests).toEqual([code, 'png'])
  })
})
