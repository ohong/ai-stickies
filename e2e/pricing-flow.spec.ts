import { expect, test } from '@playwright/test'

test('pricing explains the one-time purchase and links to free previews', async ({ page }) => {
  await page.goto('/pricing')
  await expect(page.getByRole('heading', { name: '10 stickers for $9.99' })).toBeVisible()
  await page.getByRole('link', { name: 'Start free preview' }).click()
  await expect(page).toHaveURL(/\/create$/)
})

const generationId = 'test-generation'
const previewId = 'test-preview'
const resultsUrl = `/create/results?generationId=${generationId}&selected=${previewId}&checkout=success`
const packOrder = { orderId: 'order-1', previewId, styleName: 'Chibi' }

test('waits for payment confirmation and then shows sticker progress', async ({ page }) => {
  let confirmed = false
  await page.route(`**/api/generations/${generationId}/results`, route => route.fulfill({
    json: {
      status: confirmed ? 'processing' : 'completed',
      packs: [],
      errors: [],
      totalStickersPerPack: 10,
      orders: [{ ...packOrder, purchaseStatus: confirmed ? 'paid' : 'pending', jobStatus: confirmed ? 'queued' : undefined }],
    },
  }))
  await page.goto(resultsUrl)
  await expect(page.getByRole('heading', { name: 'Confirming your payment' })).toBeVisible()
  confirmed = true
  await expect(page.getByRole('heading', { name: 'Making your stickers' })).toBeVisible()
})

test('retries a purchased pack without reopening checkout', async ({ page }) => {
  let retrying = false
  await page.route(`**/api/generations/${generationId}/results`, route => route.fulfill({
    json: {
      status: retrying ? 'processing' : 'failed',
      packs: [],
      errors: [],
      totalStickersPerPack: 10,
      orders: [{ ...packOrder, purchaseStatus: 'paid', jobStatus: retrying ? 'queued' : 'failed', canRetry: !retrying }],
    },
  }))
  await page.route('**/api/generate/packs', route => {
    expect(route.request().postDataJSON()).toEqual({ generationId, previewId })
    retrying = true
    return route.fulfill({ status: 202, json: { generationId } })
  })
  await page.goto(resultsUrl)
  await expect(page.getByRole('heading', { name: 'Chibi pack needs another try' })).toBeVisible()
  await expect(page.getByText('order-1', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Retry purchased pack' }).click()
  await expect(page.getByRole('heading', { name: 'Making your stickers' })).toBeVisible()
})
