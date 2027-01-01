import { test, expect } from '@playwright/test'

const pack = {
  id: 'deluxe',
  product: 'deluxe',
  ready: true,
  styleName: 'Chibi',
  previewId: 'my-preview',
  stickerCount: 24,
  redrawsRemaining: 2,
  repairStatus: 'done',
  stickers: Array.from({ length: 24 }, (_, index) => ({
    id: 's' + index,
    sequenceNumber: index + 1,
    emotion: 'thanks',
    imageUrl: '/art/sunny/01.webp',
    hasText: false,
    textContent: null,
  })),
}

test('deluxe keeps remaining redraws and exports 24, 16 or 8 images in pack order', async ({ page }) => {
  await page.route('**/api/generations/d/results', route =>
    route.fulfill({
      json: {
        status: 'completed',
        expectedStickers: 24,
        totalStickersPerPack: 24,
        errors: [],
        orders: [
          { orderId: 'paid-deluxe', previewId: pack.previewId, purchaseStatus: 'paid', jobStatus: 'done' },
          { orderId: 'other-order', previewId: 'another-preview', purchaseStatus: 'paid', jobStatus: 'done' },
        ],
        packs: [pack],
      },
    })
  )
  const selections: string[][] = []
  await page.route('**/api/packs/deluxe/export', route => {
    selections.push(route.request().postDataJSON().stickerIds)
    return route.fulfill({ contentType: 'application/zip', body: Buffer.from('fixture') })
  })
  await page.goto('/create/results?generationId=d')
  await expect(page.getByText('paid-deluxe', { exact: true })).toBeVisible()
  await expect(page.getByText('other-order', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Order help' })).toHaveAttribute('href', '/support')
  await expect(page.getByRole('link', { name: 'Use this character again' })).toHaveAttribute(
    'href',
    '/characters?selected=my-preview'
  )
  await expect(page.getByRole('button', { name: 'Make a gift' })).toBeVisible()
  await page.getByRole('button', { name: 'View Thanks sticker' }).first().click()
  await page.getByText('Redraw this sticker').click()
  await expect(page.getByRole('dialog').getByText(/Redraws left: 2/)).toBeVisible()
  await page.keyboard.press('Escape')
  for (const count of [24, 16, 8]) {
    await page.getByRole('button', { name: 'LINE Marketplace' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('link', { name: 'How to add this set to LINE' })).toHaveAttribute(
      'href',
      '/publish?path=market'
    )
    if (count < 24) await dialog.getByRole('button', { name: 'First ' + count }).click()
    await expect(dialog.getByRole('checkbox', { checked: true })).toHaveCount(count)
    await dialog.getByRole('button', { name: 'Download Marketplace ZIP' }).click()
    await expect(dialog).toHaveCount(0)
    expect(selections.at(-1)).toEqual(pack.stickers.slice(0, count).map(sticker => sticker.id))
  }
})

test('a paused generation shows the mixed entitlement total and backs off polling', async ({ page }) => {
  let visits = 0
  await page.clock.install()
  await page.route('**/api/generations/paused/results', route => {
    visits++
    return route.fulfill({
      json: {
        status: 'processing',
        expectedStickers: 32,
        expectedPacks: 2,
        totalStickersPerPack: 8,
        budgetResumeAt: new Date(Date.now() + 120_000).toISOString(),
        errors: [],
        packs: [pack],
      },
    })
  })
  await page.goto('/create/results?generationId=paused')
  await expect(page.getByText('24 of 32 finished')).toBeVisible()
  await expect(page.getByText(/Drawing is paused until/)).toBeVisible()
  const initialRequests = visits
  await page.clock.fastForward(30_000)
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)))
  expect(visits).toEqual(initialRequests)
})

test('a full refund ends progress without retries or a paid download', async ({ page }) => {
  await page.route('**/api/generations/refunded/results', route =>
    route.fulfill({
      json: {
        status: 'completed',
        expectedStickers: 0,
        totalStickersPerPack: 0,
        errors: [],
        packs: [],
        orders: [{ previewId: 'p1', purchaseStatus: 'refunded', stickerCount: 24 }],
      },
    })
  )
  await page.goto('/create/results?generationId=refunded')
  await expect(page.getByRole('heading', { name: 'Payment refunded' })).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Retry purchased pack|Download pack/ })).toHaveCount(0)
  await expect(page.getByRole('main').getByRole('link', { name: 'Get help' })).toHaveAttribute(
    'href',
    '/support'
  )
})
